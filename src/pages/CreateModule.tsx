import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Brain, ArrowLeft, Sparkles, PlusCircle } from 'lucide-react'
import { useBrain } from '@/context/BrainContext'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

const moduleSchema = z.object({
  name: z.string().min(2, 'O nome da parte deve ter pelo menos 2 caracteres'),
  functionName: z
    .string()
    .min(3, 'Descreva a função principal (ex: Triagem de e-mails, Análise crítica)'),
  description: z
    .string()
    .min(10, 'A descrição deve conter pelo menos 10 caracteres para orientar a IA'),
  tags: z.string().optional(),
  color: z.string().min(4, 'Selecione uma cor para identificar no mapa'),
})

type ModuleFormValues = z.infer<typeof moduleSchema>

const COLOR_OPTIONS = [
  { name: 'Índigo', value: '#4f46e5' },
  { name: 'Céu (Azul)', value: '#0284c7' },
  { name: 'Esmeralda (Verde)', value: '#059669' },
  { name: 'Âmbar (Laranja)', value: '#d97706' },
  { name: 'Rosa (Criativo)', value: '#db2777' },
  { name: 'Roxo (Racional)', value: '#7c3aed' },
  { name: 'Ardósia (Neutro)', value: '#475569' },
]

export default function CreateModule() {
  const navigate = useNavigate()
  const { addModule, modules } = useBrain()

  useEffect(() => {
    document.title = 'Criar Módulo | Agente de Integração Cerebral'
  }, [])

  const form = useForm<ModuleFormValues>({
    resolver: zodResolver(moduleSchema),
    mode: 'onTouched',
    defaultValues: {
      name: '',
      functionName: '',
      description: '',
      tags: '',
      color: '#4f46e5',
    },
  })

  const onSubmit = (values: ModuleFormValues) => {
    const rawTags = values.tags
      ? values.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : ['Personalizado']

    // Posiciona em uma área inteligente do canvas
    const xPos = 100 + ((modules.length * 140) % 600)
    const yPos = 120 + ((modules.length * 80) % 360)

    const newId = addModule({
      name: values.name.trim(),
      functionName: values.functionName.trim(),
      description: values.description.trim(),
      tags: rawTags.length > 0 ? rawTags : ['Módulo'],
      color: values.color,
      position: { x: xPos, y: yPos },
    })

    navigate(`/detalhes/${newId}`)
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 w-full space-y-6">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate(-1)}
          className="text-xs text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4 mr-1" />
          Voltar
        </Button>
      </div>

      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader className="p-6 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <PlusCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <CardTitle className="text-xl font-bold text-slate-900">
                Criar Nova Parte do Cérebro
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Adicione um novo módulo com nome, função e propósito para integrá-lo ao mapa.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-6 pt-2">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-slate-800">
                      Nome da Parte{' '}
                      <span aria-hidden="true" className="text-red-500">
                        *
                      </span>
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Ex: Radar de Tarefas, Biblioteca Mental, Filtro Crítico"
                        autoComplete="off"
                        {...field}
                      />
                    </FormControl>
                    <FormDescription className="text-[11px] text-slate-500">
                      Um nome memorável e curto para identificar no mapa mental.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="functionName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-slate-800">
                      Função Principal{' '}
                      <span aria-hidden="true" className="text-red-500">
                        *
                      </span>
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Ex: Captura e Triagem Inicial, Decisão de Prioridades"
                        autoComplete="off"
                        {...field}
                      />
                    </FormControl>
                    <FormDescription className="text-[11px] text-slate-500">
                      O papel fundamental que este módulo desempenha no ecossistema.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-slate-800">
                      Descrição Detalhada do que faz{' '}
                      <span aria-hidden="true" className="text-red-500">
                        *
                      </span>
                    </FormLabel>
                    <FormControl>
                      <Textarea
                        rows={3}
                        placeholder="Descreva que estímulos recebe, como os processa e que resultados gera para as outras partes..."
                        {...field}
                      />
                    </FormControl>
                    <FormDescription className="text-[11px] text-slate-500">
                      O agente de IA utiliza esta descrição para sugerir conexões e delegações
                      compatíveis.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="tags"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-slate-800">
                      Etiquetas / Palavras-chave (separadas por vírgula)
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="Ex: Foco, Triagem, Projetos, Revisão" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="color"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-slate-800">
                      Cor de Destaque no Mapa
                    </FormLabel>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {COLOR_OPTIONS.map((c) => {
                        const isSelected = field.value === c.value
                        return (
                          <button
                            type="button"
                            key={c.value}
                            onClick={() => field.onChange(c.value)}
                            aria-label={`Escolher cor ${c.name}`}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                              isSelected
                                ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ backgroundColor: c.value }}
                              aria-hidden="true"
                            />
                            <span>{c.name}</span>
                          </button>
                        )
                      })}
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate(-1)}
                  className="text-xs"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={form.formState.isSubmitting}
                  className="bg-indigo-600 hover:bg-indigo-700 text-xs px-5"
                >
                  Adicionar ao Cérebro Digital
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  )
}
